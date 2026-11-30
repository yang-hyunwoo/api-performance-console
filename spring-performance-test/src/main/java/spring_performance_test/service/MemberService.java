package spring_performance_test.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import spring_performance_test.constant.MemberRole;
import spring_performance_test.domain.Member;
import spring_performance_test.repository.MemberRepository;

@Service
@RequiredArgsConstructor
public class MemberService {

    private final MemberRepository memberRepository;

    private final PasswordEncoder passwordEncoder;



    public void mockUserCreate() {
        if(!memberRepository.existsByEmail("test@example.com")) {
            Member member = Member.builder()
                    .email("test@example.com")
                    .password(passwordEncoder.encode("test1234"))
                    .name("테스트 사용자")
                    .role(MemberRole.USER)
                    .build();

            memberRepository.save(member);
        }

        if(!memberRepository.existsByEmail("admin@example.com")) {
            Member admin = Member.builder()
                    .email("admin@example.com")
                    .password(passwordEncoder.encode("test1234"))
                    .name("테스트 사용자")
                    .role(MemberRole.ADMIN)
                    .build();

            memberRepository.save(admin);
        }
    }

}
