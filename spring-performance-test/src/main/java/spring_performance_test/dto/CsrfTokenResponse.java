package spring_performance_test.dto;

public record CsrfTokenResponse(
        String headerName,
        String parameterName,
        String token
) {
}