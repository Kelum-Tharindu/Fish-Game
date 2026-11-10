package com.fishcounter.backend.repository;

import com.fishcounter.backend.entity.User;
import com.fishcounter.backend.enums.*;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, Long> {
  Optional<User> findByUsername(String username);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select u from User u where u.username = :username")
  Optional<User> findForUpdateByUsername(@Param("username") String username);

  boolean existsByUsername(String username);

  Optional<User> findByGoogleSub(String googleSub);
}
