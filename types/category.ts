/**
 * Mirrors the Spring Boot `CategoryResponse` expected by:
 * GET  /api/v1/category/{uuid}
 * PATCH /api/v1/category/{uuid}
 *
 * Your controller path uses UUID, so the UI should store `uuid`.
 */
export type Category = {
  id?: number;
  uuid?: string;
  name: string;
  description?: string | null;
};

export type CategoryInput = {
  name: string;
  description: string;
};
