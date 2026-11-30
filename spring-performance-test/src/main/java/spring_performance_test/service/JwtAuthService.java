package spring_performance_test.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import spring_performance_test.security.jwt.JwtTokenProvider;
import spring_performance_test.dto.request.LoginRequest;
import spring_performance_test.dto.response.JwtLoginResponse;
import spring_performance_test.security.principal.CustomUserDetails;

@Service
@RequiredArgsConstructor
public class JwtAuthService {

    private final AuthService authService;
    private final JwtTokenProvider jwtTokenProvider;

    public JwtLoginResponse login(LoginRequest request) {

        Authentication authentication =
                authService.authenticate(request);

        CustomUserDetails principal =
                (CustomUserDetails) authentication.getPrincipal();

        String accessToken =
                jwtTokenProvider.generateAccessToken(principal);

        return new JwtLoginResponse(
                accessToken,
                "Bearer",
                jwtTokenProvider.getAccessTokenExpirationSeconds()
        );
    }
}
