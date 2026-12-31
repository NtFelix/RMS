import { Metadata } from 'next'
import { pageMetadata } from '@/lib/seo/metadata'
import FinanzGeschichte from '@/app/modern/components/finanz-geschichte'

export const metadata: Metadata = pageMetadata.funktionenFinanzverwaltung

export default function Page() {
  return <FinanzGeschichte />
}
