import { applyDecorators, type Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';

export class PageMetaDto {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** Documents a `{ data: Model }` (or `{ data: Model[] }`) success response. */
export function ApiData(model: Type<unknown>, options: { isArray?: boolean; status?: number } = {}) {
  const ref = { $ref: getSchemaPath(model) };
  return applyDecorators(
    ApiExtraModels(model),
    ApiResponse({
      status: options.status ?? 200,
      schema: {
        type: 'object',
        required: ['data'],
        properties: { data: options.isArray ? { type: 'array', items: ref } : ref },
      },
    }),
  );
}

/** Documents a paginated `{ data: Model[], meta }` response. */
export function ApiPage(model: Type<unknown>) {
  return applyDecorators(
    ApiExtraModels(model, PageMetaDto),
    ApiResponse({
      status: 200,
      schema: {
        type: 'object',
        required: ['data', 'meta'],
        properties: {
          data: { type: 'array', items: { $ref: getSchemaPath(model) } },
          meta: { $ref: getSchemaPath(PageMetaDto) },
        },
      },
    }),
  );
}
