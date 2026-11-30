package spring_performance_test.security.jwt;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import spring_performance_test.constant.MemberRole;
import spring_performance_test.dto.JwtPrincipal;

import java.io.IOException;
import java.util.List;

@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtTokenProvider jwtTokenProvider;

    @Override
    protected boolean shouldNotFilter(
            HttpServletRequest request
    ) {
        return "POST".equals(request.getMethod())
                && "/api/jwt/login".equals(request.getServletPath());
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        String token = resolveToken(request);

        if (token == null) {
            filterChain.doFilter(request, response);
            return;
        }

        try {

            Claims claims =
                    jwtTokenProvider.parseAccessToken(token);

            Long memberId =
                    jwtTokenProvider.getMemberId(claims);

            String email =
                    jwtTokenProvider.getEmail(claims);

            MemberRole role = MemberRole.valueOf(
                    jwtTokenProvider.getRole(claims)
            );

            if (memberId <= 0 || email == null || email.isBlank()) {
                throw new IllegalArgumentException(
                        "유효하지 않은 토큰 정보입니다."
                );
            }

            JwtPrincipal principal = new JwtPrincipal(
                    memberId,
                    email,
                    role
            );

            UsernamePasswordAuthenticationToken authentication =
                    UsernamePasswordAuthenticationToken.authenticated(
                            principal,
                            null,
                            List.of(
                                    new SimpleGrantedAuthority(
                                            "ROLE_" + role.name()
                                    )
                            )
                    );

            SecurityContext context =
                    SecurityContextHolder.createEmptyContext();

            context.setAuthentication(authentication);

            SecurityContextHolder.setContext(context);

        } catch (JwtException | IllegalArgumentException
                 | NullPointerException e) {

            SecurityContextHolder.clearContext();

            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType("application/json");
            response.setCharacterEncoding("UTF-8");
            response.setHeader("WWW-Authenticate",
                    "Bearer error=\"invalid_token\"");

            response.getWriter().write(
                    """
                    {"message":"유효하지 않거나 만료된 토큰입니다."}
                    """
            );

            return;
        }

        filterChain.doFilter(request, response);
    }

    private String resolveToken(HttpServletRequest request) {

        String authorization =
                request.getHeader(HttpHeaders.AUTHORIZATION);

        if (authorization == null
                || !authorization.regionMatches(
                true, 0, BEARER_PREFIX, 0,
                BEARER_PREFIX.length()
        )) {
            return null;
        }

        return authorization.substring(BEARER_PREFIX.length());
    }
}