
import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { ApiOperation } from "../types/api";

/* ========================================
   Types
======================================== */

export interface SavedService {
    id: string;
    project: string;
    name: string;
    importMode: "url" | "json";
    openApiUrl: string;
    baseUrl: string;
    operations: ApiOperation[];
    source: string;
}

interface OpenApiStore {
    services: SavedService[];
}

/* ========================================
   Constants
======================================== */

const STORAGE_KEY = "k6-openapi-services-v1";

/* ========================================
   Legacy OpenAPI Compatibility Store

   기존 브라우저에 저장된 서비스 데이터를
   마이그레이션하기 위한 읽기 전용 Store
======================================== */

export const useOpenApiStore = create<OpenApiStore>()(
    persist<OpenApiStore>(
        () => ({
            services: [],
        }),
        {
            name: STORAGE_KEY,

            partialize: (state) => ({
                services: state.services,
            }),
        }
    )
);