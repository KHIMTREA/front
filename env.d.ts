declare namespace NodeJS {
  interface ProcessEnv {
    /** Full backend origin when not using Next rewrites (e.g. http://localhost:8080). */
    NEXT_PUBLIC_API_URL?: string;
    /** Spring Boot base URL used only by next.config rewrites when NEXT_PUBLIC_API_URL is unset. */
    SPRING_BOOT_API_URL?: string;
    /**
     * Path segment(s) after the Spring origin that match `/api/*` from the browser.
     * Default `api` → rewrite `/api/foo` to `{SPRING_BOOT_API_URL}/api/foo`.
     * Set to empty to map `/api/foo` → `{SPRING_BOOT_API_URL}/foo`.
     */
    SPRING_BOOT_API_PATH_PREFIX?: string;
  }
}
