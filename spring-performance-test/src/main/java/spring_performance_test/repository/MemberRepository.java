package spring_performance_test.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import spring_performance_test.domain.Member;

import java.util.Optional;

public interface MemberRepository extends JpaRepository<Member, Long> {

    Optional<Member> findByEmail(String email);

    boolean existsByEmail(String email);

}