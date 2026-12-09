import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { toast } from 'sonner';
import { ApiError } from './types';
import { getApiErrorMessage } from './parse-api-error';

declare module 'axios' {
  export interface AxiosRequestConfig {
    skipGlobalErrorToast?: boolean;
  }
}

export const JWT_STORAGE_KEY = 'jwt_access_token';
export const API_BASE_URL_STORAGE_KEY = 'smartbeton_api_base_url';
export const AUTH_UNAUTHORIZED_EVENT = 'auth:unauthorized';

const API_PREFIX = '/api/v1';

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '').replace(/\/api\/v1$/i, '');
}

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem(API_BASE_URL_STORAGE_KEY);
    if (stored && stored.trim()) {
      return normalizeBaseUrl(stored);
    }
  }
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  if (typeof envUrl === 'string' && envUrl.trim()) {
    return normalizeBaseUrl(envUrl);
  }
  return '';
}

export function setApiBaseUrl(url: string): void {
  if (typeof window === 'undefined') return;
  const normalized = normalizeBaseUrl(url);
  if (normalized) {
    localStorage.setItem(API_BASE_URL_STORAGE_KEY, normalized);
  } else {
    localStorage.removeItem(API_BASE_URL_STORAGE_KEY);
  }
}

export function isLocalDemoMode(): boolean {
  return !getApiBaseUrl();
}

function resolveFullApiPrefix(): string {
  const base = getApiBaseUrl();
  return base ? `${base}${API_PREFIX}` : API_PREFIX;
}

function shouldShowGlobalErrorToast(statusCode: number): boolean {
  if (statusCode === 401) return false;
  return statusCode >= 400;
}

function extractServerErrorMessage(data: unknown): string | null {
  if (!data) return null;
  if (typeof data === 'string' && data.trim()) {
    return data.trim();
  }
  if (typeof data === 'object') {
    const record = data as Record<string, unknown>;
    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message.trim();
    }
    if (Array.isArray(record.message)) {
      const parts = record.message
        .map((item) => (typeof item === 'string' ? item.trim() : String(item)))
        .filter(Boolean);
      if (parts.length > 0) return parts.join(' • ');
    }
    if (typeof record.error === 'string' && record.error.trim()) {
      return record.error.trim();
    }
    if (Array.isArray(record.errors)) {
      const parts = record.errors
        .map((item) => {
          if (typeof item === 'string') return item.trim();
          if (typeof item === 'object' && item && 'message' in item) {
            return String((item as Record<string, unknown>).message).trim();
          }
          return String(item);
        })
        .filter(Boolean);
      if (parts.length > 0) return parts.join(' • ');
    }
  }
  return null;
}

class ApiClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: resolveFullApiPrefix(),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors() {
    this.client.interceptors.request.use(
      (config: InternalAxiosRequestConfig) => {
        config.baseURL = resolveFullApiPrefix();
        if (typeof FormData !== 'undefined' && config.data instanceof FormData && config.headers) {
          if (typeof config.headers.delete === 'function') {
            config.headers.delete('Content-Type');
          }
          delete (config.headers as Record<string, unknown>)['Content-Type'];
        }
        const token = this.getToken();
        if (token && config.headers) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error),
    );

    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        // Preserve network errors (no response) so offline-queue detection works
        if (!error.response) {
          return Promise.reject(error);
        }

        const statusCode = error.response.status || 500;
        const serverMessage = extractServerErrorMessage(error.response.data);
        const message = serverMessage
          ? getApiErrorMessage(serverMessage, 'خطایی رخ داد')
          : getApiErrorMessage(error, 'خطایی رخ داد');

        const apiError = new ApiError(message, statusCode);

        if (error.response.data && typeof error.response.data === 'object') {
          const data = error.response.data as Record<string, unknown>;
          if (typeof data.error === 'string') {
            apiError.error = data.error;
          }
        }

        if (statusCode === 401) {
          this.handleUnauthorized();
        } else if (
          shouldShowGlobalErrorToast(statusCode) &&
          !error.config?.skipGlobalErrorToast &&
          typeof window !== 'undefined'
        ) {
          toast.error(message, { id: `api-error:${message}` });
          apiError.globalToastShown = true;
        }

        return Promise.reject(apiError);
      },
    );
  }

  private getToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(JWT_STORAGE_KEY);
  }

  private handleUnauthorized() {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(JWT_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
    }
  }

  get instance(): AxiosInstance {
    return this.client;
  }
}

export const apiClient = new ApiClient().instance;
