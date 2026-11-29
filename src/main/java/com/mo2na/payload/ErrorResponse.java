package com.mo2na.payload;

/**
 * Standard error envelope matching the API Contract.
 */
public record ErrorResponse(
        boolean success,
        ErrorDetail error
) {
    public static ErrorResponse of(String code, String message, Object details) {
        return new ErrorResponse(false, new ErrorDetail(code, message, details));
    }

    public record ErrorDetail(
            String code,
            String message,
            Object details
    ) {
    }
}
