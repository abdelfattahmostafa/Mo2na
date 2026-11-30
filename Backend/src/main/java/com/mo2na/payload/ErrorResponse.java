package com.mo2na.payload;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Standard error envelope matching the API Contract.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ErrorResponse(
        boolean success,
        ErrorDetail error
) {
    public static ErrorResponse of(String code, String message, Object details) {
        return new ErrorResponse(false, new ErrorDetail(code, message, details));
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ErrorDetail(
            String code,
            String message,
            Object details
    ) {
    }
}
