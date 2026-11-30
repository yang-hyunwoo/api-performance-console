package spring_performance_test.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import spring_performance_test.dto.request.LoginRequest;
import spring_performance_test.dto.response.JwtLoginResponse;
import spring_performance_test.service.JwtAuthService;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/jwt")
public class JwtAuthController {

    private final JwtAuthService jwtAuthService;

    @PostMapping("/login")
    public ResponseEntity<JwtLoginResponse> login(
            @Valid @RequestBody LoginRequest request
    ) {

        JwtLoginResponse response =
                jwtAuthService.login(request);

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header("Pragma", "no-cache")
                .body(response);
    }
}
