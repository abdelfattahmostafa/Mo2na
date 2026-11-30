package com.mo2na.payload;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Standard success envelope matching the API Contract.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiResponse<T>(
        boolean success,
        T data
) {
    public static <T> ApiResponse<T> ok(T data) {
        return new ApiResponse<>(true, data);
    }
}
