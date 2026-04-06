export interface ApiErrorResponseData {
  detail?:
    | string
    | Array<{
        loc?: string[];
        msg?: string;
      }>;
  message?: string;
  [key: string]: unknown;
}

export interface ApiErrorResponse {
  data?: ApiErrorResponseData;
  status?: number;
}

export interface ApiError {
  response?: ApiErrorResponse;
  message?: string;
  code?: string;
}

export const getApiErrorDetail = (
  error: unknown,
  fallback: string
): string => {
  const apiError = error as ApiError;
  const detail = apiError.response?.data?.detail;
  const detailMessage =
    typeof detail === 'string'
      ? detail
      : Array.isArray(detail)
        ? detail
            .map((item) => item?.msg)
            .filter((msg): msg is string => Boolean(msg))
            .join(', ')
        : undefined;

  return (
    detailMessage ||
    apiError.response?.data?.message ||
    apiError.message ||
    fallback
  );
};

export const getApiErrorStatus = (error: unknown): number | undefined => {
  const apiError = error as ApiError;
  return apiError.response?.status;
};

export const toApiError = (error: unknown): ApiError => error as ApiError;
