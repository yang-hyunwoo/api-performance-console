package spring_performance_test.config;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.authentication.session.CompositeSessionAuthenticationStrategy;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;

import java.util.List;

@Configuration
public class SessionSecurityConfig {

    @Bean
    public SecurityContextRepository sessionSecurityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    public CsrfTokenRepository sessionCsrfTokenRepository() {
        return new HttpSessionCsrfTokenRepository();
    }

    @Bean
    public SessionAuthenticationStrategy sessionAuthenticationStrategy(
            CsrfTokenRepository sessionCsrfTokenRepository
    ) {

        return new CompositeSessionAuthenticationStrategy(
                List.of(
                        new ChangeSessionIdAuthenticationStrategy(),
                        new CsrfAuthenticationStrategy(
                                sessionCsrfTokenRepository
                        )
                )
        );
    }

    @Bean
    @Order(2)
    public SecurityFilterChain sessionSecurityFilterChain(
            HttpSecurity http,
            SecurityContextRepository sessionSecurityContextRepository,
            CsrfTokenRepository sessionCsrfTokenRepository,
            SessionAuthenticationStrategy sessionAuthenticationStrategy
    ) throws Exception {

        http
                .securityMatcher("/api/session/**")

                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)

                .csrf(csrf -> csrf
                        .csrfTokenRepository(
                                sessionCsrfTokenRepository
                        )
                )

                .sessionManagement(session -> session
                        .sessionCreationPolicy(
                                SessionCreationPolicy.IF_REQUIRED
                        )
                        .sessionAuthenticationStrategy(
                                sessionAuthenticationStrategy
                        )
                )

                .securityContext(context -> context
                        .requireExplicitSave(true)
                        .securityContextRepository(
                                sessionSecurityContextRepository
                        )
                )

                .authorizeHttpRequests(auth -> auth

                        .requestMatchers(
                                HttpMethod.GET,
                                "/api/session/csrf"
                        ).permitAll()

                        .requestMatchers(
                                HttpMethod.POST,
                                "/api/session/login"
                        ).permitAll()

                        .requestMatchers(
                                "/api/session/members",
                                "/api/session/members/**"
                        ).hasRole("ADMIN")

                        .anyRequest().authenticated()
                )

                .exceptionHandling(exception -> exception

                        .authenticationEntryPoint(
                                (request, response, e) -> {

                                    response.setStatus(
                                            HttpServletResponse.SC_UNAUTHORIZED
                                    );

                                    response.setContentType(
                                            "application/json"
                                    );

                                    response.setCharacterEncoding("UTF-8");

                                    response.getWriter().write(
                                            """
                                            {"message":"인증이 필요합니다."}
                                            """
                                    );
                                }
                        )

                        .accessDeniedHandler(
                                (request, response, e) -> {

                                    response.setStatus(
                                            HttpServletResponse.SC_FORBIDDEN
                                    );

                                    response.setContentType(
                                            "application/json"
                                    );

                                    response.setCharacterEncoding("UTF-8");

                                    response.getWriter().write(
                                            """
                                            {"message":"접근 권한이 없거나 CSRF 토큰이 유효하지 않습니다."}
                                            """
                                    );
                                }
                        )
                )

                .logout(logout -> logout

                        .logoutUrl("/api/session/logout")

                        .invalidateHttpSession(true)
                        .clearAuthentication(true)
                        .deleteCookies("JSESSIONID")

                        .logoutSuccessHandler(
                                (request, response, authentication) -> {

                                    response.setStatus(
                                            HttpServletResponse.SC_OK
                                    );

                                    response.setContentType(
                                            "application/json"
                                    );

                                    response.setCharacterEncoding("UTF-8");

                                    response.getWriter().write(
                                            """
                                            {"message":"로그아웃되었습니다."}
                                            """
                                    );
                                }
                        )

                        .permitAll()
                );

        return http.build();
    }
}