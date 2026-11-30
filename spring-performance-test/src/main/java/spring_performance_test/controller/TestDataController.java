package spring_performance_test.controller;

import java.util.Map;
import java.util.Optional;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import spring_performance_test.seed.TestDataSeeder;
import spring_performance_test.service.MemberService;

@RestController
@RequestMapping("/api/test-data")
@RequiredArgsConstructor
public class TestDataController {

    private final TestDataSeeder testDataSeeder;
    private final MemberService memberService;

    @PostMapping("/seed")
    public ResponseEntity<Map<String, Object>> seed(
            @RequestParam(defaultValue = "100000") int count
    ) {
        int inserted = testDataSeeder.seed(count);

        return ResponseEntity.ok(
                Map.of(
                        "inserted", inserted,
                        "message", "Test data created successfully"
                )
        );
    }

    @PostMapping("/user-create")
    public ResponseEntity<Void> userCreate() {
        memberService.mockUserCreate();
        return ResponseEntity.of(Optional.empty());
    }
}