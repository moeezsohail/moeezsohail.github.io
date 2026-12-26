import { HomePage } from '@/components/home-page';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  alternates: { canonical: '/' }
};

export default function Page() {
  return <HomePage />;
}
