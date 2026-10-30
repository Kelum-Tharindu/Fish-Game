package com.fishcounter.backend.repository;

import com.fishcounter.backend.entity.User;
import com.fishcounter.backend.enums.*;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;

public interface UserRepository extends JpaRepository<User, Long> {
  Optional<User> findByUsername(String username);

  boolean existsByUsername(String username);
}
