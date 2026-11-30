package spring_performance_test.service;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.stereotype.Service;
import spring_performance_test.dto.request.LoginRequest;
import spring_performance_test.dto.response.SessionLoginResponse;
import spring_performance_test.security.principal.CustomUserDetails;

@Service
public class SessionAuthService {

    private final AuthService authService;

    private final SecurityContextRepository securityContextRepository;

    private final SessionAuthenticationStrategy sessionAuthenticationStrategy;

    public SessionAuthService(
            AuthService authService,

            @Qualifier("sessionSecurityContextRepository")
            SecurityContextRepository securityContextRepository,

            @Qualifier("sessionAuthenticationStrategy")
            SessionAuthenticationStrategy sessionAuthenticationStrategy
    ) {
        this.authService = authService;
        this.securityContextRepository = securityContextRepository;
        this.sessionAuthenticationStrategy = sessionAuthenticationStrategy;
    }

    public SessionLoginResponse login(
            LoginRequest loginRequest,
            HttpServletRequest request,
            HttpServletResponse response
    ) {

        // 1. 이메일 및 비밀번호 검증
        Authentication authentication =
                authService.authenticate(loginRequest);

        // 2. 세션 고정 공격 방지 및 기존 CSRF 토큰 제거
        sessionAuthenticationStrategy.onAuthentication(
                authentication,
                request,
                response
        );

        // 3. 새로운 SecurityContext 생성
        SecurityContext context =
                SecurityContextHolder.createEmptyContext();

        // 4. 인증 정보 저장
        context.setAuthentication(authentication);

        // 5. 현재 요청에 인증 정보 적용
        SecurityContextHolder.setContext(context);

        // 6. HttpSession에 SecurityContext 저장
        securityContextRepository.saveContext(
                context,
                request,
                response
        );

        // 7. 인증된 회원 정보 반환
        CustomUserDetails principal =
                (CustomUserDetails) authentication.getPrincipal();

        return new SessionLoginResponse(
                principal.getMemberId(),
                principal.getEmail(),
                principal.getName(),
                principal.getRole()
        );
    }
}
