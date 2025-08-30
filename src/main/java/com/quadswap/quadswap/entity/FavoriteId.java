package com.quadswap.quadswap.entity;
// com/quadswap/entity/FavoriteId.java
import jakarta.persistence.Embeddable;
import lombok.Getter;
import lombok.Setter;

import java.io.Serializable;
import java.util.Objects;

@Embeddable
@Getter
@Setter
public class FavoriteId implements Serializable {
    private Long userId;
    private Long listingId;

    public FavoriteId() {}
    public FavoriteId(Long userId, Long listingId) { this.userId=userId; this.listingId=listingId; }

    @Override public boolean equals(Object o){ if(this==o) return true;
        if(!(o instanceof FavoriteId)) return false;
        FavoriteId f=(FavoriteId) o; return Objects.equals(userId,f.userId)&&Objects.equals(listingId,f.listingId); }
    @Override public int hashCode(){ return Objects.hash(userId, listingId); }
}

