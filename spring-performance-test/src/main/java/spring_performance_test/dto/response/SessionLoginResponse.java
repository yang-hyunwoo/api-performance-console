package spring_performance_test.dto.response;


import spring_performance_test.constant.MemberRole;

public record SessionLoginResponse(
        Long memberId,
        String email,
        String name,
        MemberRole role
) {
}
