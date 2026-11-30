package spring_performance_test.dto;

import spring_performance_test.constant.MemberRole;

public record JwtPrincipal(
        Long memberId,
        String email,
        MemberRole role
) {
}