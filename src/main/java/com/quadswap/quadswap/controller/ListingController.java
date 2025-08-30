package com.quadswap.quadswap.controller;

import com.quadswap.quadswap.model.ApiResponse;
import com.quadswap.quadswap.model.listing.*;
import com.quadswap.quadswap.service.ListingService;
import org.springframework.data.domain.Page;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/listings")
public class ListingController {
    private final ListingService listingService;
    public ListingController(ListingService listingService) { this.listingService = listingService; }

    @PostMapping
    public ApiResponse<ListingResponse> create(@RequestBody CreateListingRequest req) {
        return ApiResponse.ok(listingService.create(req));
    }

    @GetMapping
    public ApiResponse<Page<ListingResponse>> list(@RequestParam(defaultValue = "0") int page,
                                                   @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.ok(listingService.list(page, size));
    }

    @GetMapping("/{id}")
    public ApiResponse<ListingResponse> get(@PathVariable Long id) {
        return ApiResponse.ok(listingService.get(id));
    }
}