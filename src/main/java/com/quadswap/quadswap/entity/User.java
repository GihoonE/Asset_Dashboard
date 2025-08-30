package com.quadswap.quadswap.entity;

import com.quadswap.quadswap.entity.base.BaseTimeEntity;
import com.quadswap.quadswap.entity.enums.Role;
import com.quadswap.quadswap.entity.enums.UserStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.Set;

@Entity
@Table(name = "users")
@Getter
@Setter
public class User extends BaseTimeEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable=false, unique = true, length=255)
    private String email;

    @Column(nullable=false, length=80)
    private String nickname;

    private Integer gradYear;

    @Enumerated(EnumType.STRING)
    @Column(nullable=false, length=20)
    private UserStatus status = UserStatus.ACTIVE;

    @ElementCollection(targetClass = Role.class, fetch = FetchType.EAGER)
    @CollectionTable(name = "user_roles", joinColumns = @JoinColumn(name = "user_id"))
    @Enumerated(EnumType.STRING)
    @Column(name = "role", nullable = false, length = 32)
    private Set<Role> roles;

    // getters/setters
}