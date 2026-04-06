export interface ApiErrorResponseData {
  detail?: string;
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
}

export const getApiErrorDetail = (
  error: unknown,
  fallback: string
): string => {
  const apiError = error as ApiError;
  return (
    apiError.response?.data?.detail ||
    apiError.response?.data?.message ||
    apiError.message ||
    fallback
  );
};

export const getApiErrorStatus = (error: unknown): number | undefined => {
  const apiError = error as ApiError;
  return apiError.response?.status;
};
