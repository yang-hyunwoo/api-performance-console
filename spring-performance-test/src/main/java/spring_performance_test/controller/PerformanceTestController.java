package spring_performance_test.controller;

import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/test")
@Tag(name = "헤더 테스트", description = "헤더 테스트")
public class PerformanceTestController {

    private static final String TOKEN = "test-token-1234";
    private static final String API_KEY = "test-api-key-1234";

    // 인증 없는 API
    @GetMapping("/public")
    public ResponseEntity<?> publicApi() {
        return ResponseEntity.ok(Map.of(
                "message", "success"
        ));
    }

    // Bearer Token 검증
    @GetMapping("/bearer")
    public ResponseEntity<?> bearer(
            @RequestHeader(
                    value = "Authorization",
                    required = false
            ) String authorization
    ) {
        if (!("Bearer " + TOKEN).equals(authorization)) {
            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of(
                            "message", "Invalid token"
                    ));
        }

        return ResponseEntity.ok(Map.of(
                "message", "Bearer authentication success"
        ));
    }

    // Custom Header 검증
    @GetMapping("/header")
    public ResponseEntity<?> header(
            @RequestHeader(
                    value = "X-API-KEY",
                    required = false
            ) String apiKey
    ) {
        if (!API_KEY.equals(apiKey)) {
            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of(
                            "message", "Invalid API Key"
                    ));
        }

        return ResponseEntity.ok(Map.of(
                "message", "Header authentication success"
        ));
    }

    // Bearer Token + Custom Header 검증
    @GetMapping("/combined")
    public ResponseEntity<?> combined(
            @RequestHeader(
                    value = "Authorization",
                    required = false
            ) String authorization,

            @RequestHeader(
                    value = "X-API-KEY",
                    required = false
            ) String apiKey
    ) {
        if (!("Bearer " + TOKEN).equals(authorization)
                || !API_KEY.equals(apiKey)) {
            return ResponseEntity
                    .status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of(
                            "message", "Authentication failed"
                    ));
        }

        return ResponseEntity.ok(Map.of(
                "message", "Authentication success"
        ));
    }

    // 시나리오 테스트용 토큰 발급
    @PostMapping("/login")
    public ResponseEntity<?> login() {
        System.out.println(":::::::::::::::"+TOKEN);
        return ResponseEntity.ok(Map.of(
                "accessToken", TOKEN,
                "tokenType", "Bearer"
        ));
    }
}