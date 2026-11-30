package spring_performance_test.controller;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import spring_performance_test.security.principal.CustomUserDetails;

import java.util.Map;

@RestController
@RequestMapping("/api/session")
public class SessionMemberController {

    @GetMapping("/me")
    public Map<String, Object> me(
            @AuthenticationPrincipal CustomUserDetails principal
    ) {

        return Map.of(
                "memberId", principal.getMemberId(),
                "email", principal.getEmail(),
                "role", principal.getRole()
        );
    }

    @GetMapping("/members/check")
    public Map<String, Object> checkAdmin(
            @AuthenticationPrincipal CustomUserDetails principal
    ) {

        return Map.of(
                "memberId", principal.getMemberId(),
                "role", principal.getRole(),
                "message", "관리자 인증 성공"
        );
    }

    @PostMapping("/csrf-check")
    public Map<String, Object> checkCsrf(
            @AuthenticationPrincipal CustomUserDetails principal
    ) {
        return Map.of(
                "memberId", principal.getMemberId(),
                "email", principal.getEmail(),
                "message", "CSRF 검증 성공"
        );
    }
}
