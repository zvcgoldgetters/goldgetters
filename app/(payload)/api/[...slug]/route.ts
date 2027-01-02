/* THIS FILE WAS GENERATED AUTOMATICALLY BY PAYLOAD. */
/* DO NOT MODIFY IT BECAUSE IT COULD BE REWRITTEN AT ANY TIME. */
import { getRequestPayloadConfig } from '@/payload/config/requestPayloadConfig';
import {
  REST_DELETE,
  REST_GET,
  REST_OPTIONS,
  REST_PATCH,
  REST_POST,
  REST_PUT,
} from '@payloadcms/next/routes';

export const GET = async (
  request: Request,
  args: Parameters<ReturnType<typeof REST_GET>>[1],
) => REST_GET(await getRequestPayloadConfig())(request, args);
export const POST = async (
  request: Request,
  args: Parameters<ReturnType<typeof REST_POST>>[1],
) => REST_POST(await getRequestPayloadConfig())(request, args);
export const DELETE = async (
  request: Request,
  args: Parameters<ReturnType<typeof REST_DELETE>>[1],
) => REST_DELETE(await getRequestPayloadConfig())(request, args);
export const PATCH = async (
  request: Request,
  args: Parameters<ReturnType<typeof REST_PATCH>>[1],
) => REST_PATCH(await getRequestPayloadConfig())(request, args);
export const PUT = async (
  request: Request,
  args: Parameters<ReturnType<typeof REST_PUT>>[1],
) => REST_PUT(await getRequestPayloadConfig())(request, args);
export const OPTIONS = async (
  request: Request,
  args: Parameters<ReturnType<typeof REST_OPTIONS>>[1],
) => REST_OPTIONS(await getRequestPayloadConfig())(request, args);
