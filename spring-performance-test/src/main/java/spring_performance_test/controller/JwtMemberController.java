package spring_performance_test.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import spring_performance_test.dto.JwtPrincipal;

import java.util.Map;

@RestController
@RequestMapping("/api/jwt")
@RequiredArgsConstructor
public class JwtMemberController {


    @GetMapping("/me")
    public Map<String, Object> me(
            @AuthenticationPrincipal JwtPrincipal principal
    ) {

        return Map.of(
                "memberId", principal.memberId(),
                "email", principal.email(),
                "role", principal.role()
        );
    }

    @GetMapping("/members/check")
    public Map<String, Object> checkAdmin(
            @AuthenticationPrincipal JwtPrincipal principal
    ) {

        return Map.of(
                "memberId", principal.memberId(),
                "role", principal.role(),
                "message", "관리자 인증 성공"
        );
    }


}
