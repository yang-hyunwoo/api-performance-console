package spring_performance_test.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import spring_performance_test.dto.CsrfTokenResponse;
import spring_performance_test.dto.request.LoginRequest;
import spring_performance_test.dto.response.SessionLoginResponse;
import spring_performance_test.service.SessionAuthService;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/session")
public class SessionAuthController {

    private final SessionAuthService sessionAuthService;

    @GetMapping("/csrf")
    public ResponseEntity<CsrfTokenResponse> csrf(
            CsrfToken csrfToken
    ) {

        CsrfTokenResponse response = new CsrfTokenResponse(
                csrfToken.getHeaderName(),
                csrfToken.getParameterName(),
                csrfToken.getToken()
        );

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(response);
    }

    @PostMapping("/login")
    public ResponseEntity<SessionLoginResponse> login(
            @Valid @RequestBody LoginRequest loginRequest,
            HttpServletRequest request,
            HttpServletResponse response
    ) {

        SessionLoginResponse loginResponse =
                sessionAuthService.login(
                        loginRequest,
                        request,
                        response
                );

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(loginResponse);
    }
}