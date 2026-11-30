package spring_performance_test.security.jwt;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Component;
import spring_performance_test.security.principal.CustomUserDetails;

import javax.crypto.SecretKey;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;

@Component
public class JwtTokenProvider {

    private final SecretKey secretKey;
    private final JwtParser jwtParser;
    private final String issuer;
    private final Duration accessTokenExpiration;

    public JwtTokenProvider(JwtProperties properties) {

        byte[] keyBytes =
                Decoders.BASE64.decode(properties.secret());

        if (keyBytes.length < 32) {
            throw new IllegalArgumentException(
                    "JWT Secret Key는 최소 256bit 이상이어야 합니다."
            );
        }

        this.secretKey = Keys.hmacShaKeyFor(keyBytes);
        this.issuer = properties.issuer();
        this.accessTokenExpiration =
                properties.accessTokenExpiration();

        if (accessTokenExpiration.isZero()
                || accessTokenExpiration.isNegative()) {

            throw new IllegalArgumentException(
                    "Access Token 유효시간은 양수여야 합니다."
            );
        }

        this.jwtParser = Jwts.parser()
                .verifyWith(secretKey)
                .requireIssuer(issuer)
                .require("tokenType", "ACCESS")
                .build();
    }

    public String generateAccessToken(
            CustomUserDetails principal
    ) {

        Instant now = Instant.now();

        Instant expiration =
                now.plus(accessTokenExpiration);

        return Jwts.builder()
                .issuer(issuer)
                .subject(principal.getMemberId().toString())
                .claim("email", principal.getEmail())
                .claim("role", principal.getRole().name())
                .claim("tokenType", "ACCESS")
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiration))
                .signWith(secretKey, Jwts.SIG.HS256)
                .compact();
    }

    public Claims parseAccessToken(String token) {

        Claims claims = jwtParser
                .parseSignedClaims(token)
                .getPayload();

        if (claims.getExpiration() == null) {
            throw new IllegalArgumentException(
                    "만료 시간이 없는 토큰입니다."
            );
        }

        return claims;
    }

    public Long getMemberId(Claims claims) {
        return Long.valueOf(claims.getSubject());
    }

    public String getEmail(Claims claims) {
        return claims.get("email", String.class);
    }

    public String getRole(Claims claims) {
        return claims.get("role", String.class);
    }

    public long getAccessTokenExpirationSeconds() {
        return accessTokenExpiration.toSeconds();
    }
}