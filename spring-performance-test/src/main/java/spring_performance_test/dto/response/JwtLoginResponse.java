package spring_performance_test.dto.response;

public record JwtLoginResponse(
        String accessToken,
        String tokenType,
        long expiresIn
) {
}
