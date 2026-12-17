package com.ecommerce.auth;

import com.ecommerce.auth.dto.AuthResponse;
import com.ecommerce.auth.dto.LoginRequest;
import com.ecommerce.auth.dto.RefreshTokenRequest;
import com.ecommerce.auth.dto.RegisterRequest;
import com.ecommerce.common.exception.ConflictException;
import com.ecommerce.common.exception.DomainException;
import com.ecommerce.config.AppProperties;
import com.ecommerce.security.JwtService;
import com.ecommerce.security.TokenRevocationStore;
import com.ecommerce.security.UserPrincipal;
import com.ecommerce.user.Role;
import com.ecommerce.user.RoleName;
import com.ecommerce.user.RoleRepository;
import com.ecommerce.user.User;
import com.ecommerce.user.UserRepository;
import com.ecommerce.user.dto.UserResponse;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final TokenRevocationStore tokenRevocationStore;
    private final AppProperties appProperties;

    public AuthService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            PasswordEncoder passwordEncoder,
            AuthenticationManager authenticationManager,
            JwtService jwtService,
            TokenRevocationStore tokenRevocationStore,
            AppProperties appProperties
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
        this.tokenRevocationStore = tokenRevocationStore;
        this.appProperties = appProperties;
    }

    @Transactional
    public AuthResponse registerCustomer(RegisterRequest request) {
        return createUserWithRole(request, RoleName.ROLE_CUSTOMER);
    }

    @Transactional
    public AuthResponse bootstrapAdmin(String providedToken, RegisterRequest request) {
        String configuredToken = appProperties.adminBootstrapToken();
        if (configuredToken == null || configuredToken.isBlank()) {
            throw new AccessDeniedException("Admin bootstrap is disabled");
        }
        if (providedToken == null || !MessageDigest.isEqual(
                configuredToken.getBytes(StandardCharsets.UTF_8),
                providedToken.getBytes(StandardCharsets.UTF_8)
        )) {
            throw new AccessDeniedException("Invalid bootstrap token");
        }
        if (userRepository.existsByRoleName(RoleName.ROLE_ADMIN)) {
            throw new ConflictException("ADMIN_ALREADY_EXISTS", "Initial admin account has already been provisioned");
        }
        return createUserWithRole(request, RoleName.ROLE_ADMIN);
    }

    private AuthResponse createUserWithRole(RegisterRequest request, RoleName roleName) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ConflictException("EMAIL_ALREADY_REGISTERED", "An account with this email already exists");
        }

        Role role = roleRepository.findByName(roleName)
                .orElseThrow(() -> new IllegalStateException("Required role missing in database: " + roleName));

        String hashedPassword = passwordEncoder.encode(request.password());
        User saved = userRepository.saveAndFlush(new User(
                role,
                normalizedEmail,
                hashedPassword,
                request.fullName().trim(),
                request.phone() != null ? request.phone().trim() : null
        ));

        return issueTokens(saved);
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(normalizedEmail, request.password())
        );

        UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new BadCredentialsException("Invalid email or password"));

        return issueTokens(user);
    }

    @Transactional(readOnly = true)
    public AuthResponse refresh(RefreshTokenRequest request) {
        Claims claims;
        try {
            claims = jwtService.parseAndValidate(request.refreshToken());
        } catch (JwtException ex) {
            throw new DomainException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN", "Refresh token is invalid or expired");
        }

        if (!jwtService.isRefreshToken(claims) || tokenRevocationStore.isRevoked(claims.getId())) {
            throw new DomainException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH_TOKEN", "Refresh token is invalid or revoked");
        }

        Long userId = jwtService.extractUserId(claims);
        User user = userRepository.findById(userId)
                .filter(User::isActive)
                .orElseThrow(() -> new DomainException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "User account unavailable"));

        // Rotate refresh token by revoking the used token ID
        revokeClaims(claims);
        return issueTokens(user);
    }

    public void logout(String authorizationHeader) {
        if (authorizationHeader == null || !authorizationHeader.startsWith("Bearer ")) {
            return;
        }
        String token = authorizationHeader.substring("Bearer ".length()).trim();
        if (token.isEmpty()) {
            return;
        }
        try {
            Claims claims = jwtService.parseAndValidate(token);
            revokeClaims(claims);
        } catch (JwtException ignored) {
            // Token already expired or invalid
        }
    }

    private void revokeClaims(Claims claims) {
        Instant expiration = claims.getExpiration().toInstant();
        Duration remaining = Duration.between(Instant.now(), expiration);
        if (!remaining.isNegative() && !remaining.isZero()) {
            tokenRevocationStore.revoke(claims.getId(), remaining);
        }
    }

    private AuthResponse issueTokens(User user) {
        UserPrincipal principal = new UserPrincipal(user);
        String accessToken = jwtService.generateAccessToken(principal);
        String refreshToken = jwtService.generateRefreshToken(principal);
        return AuthResponse.bearer(
                accessToken,
                refreshToken,
                jwtService.getAccessExpirationSeconds(),
                UserResponse.from(user)
        );
    }
}
