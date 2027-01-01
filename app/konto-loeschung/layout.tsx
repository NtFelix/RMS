import type { PropsWithChildren } from "react"
import type { Metadata } from "next"
import { pageMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = pageMetadata.kontoLoeschung

export default function KontoLoeschungLayout({ children }: PropsWithChildren) {
    return children
}
