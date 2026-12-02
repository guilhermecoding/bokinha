import { cacheLife } from 'next/cache';

export default async function Footer() {
  'use cache';
  cacheLife('days');

  return (
    <footer className='w-full my-6 flex justify-center'>
      <span className='text-sm text-muted-foreground'>
        Desenvolvido por <strong>João Guilherme</strong> &copy; {new Date().getFullYear()} - v2.1.3
      </span>
    </footer>
  );
}
