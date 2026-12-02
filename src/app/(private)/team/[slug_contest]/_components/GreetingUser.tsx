'use client';

import messageHour from '@/lib/message-hour';
import { useEffect, useState } from 'react';

interface GreetingProps {
  firstName: string;
  contestName?: string;
}

export default function GreetingUser({
  firstName,
  contestName,
}: GreetingProps) {
  const [greeting, setGreeting] = useState<string>('Olá');

  useEffect(() => {
    const updateGreeting = () => {
      setGreeting(messageHour(new Date().getHours()));
    };

    const timeout = setTimeout(updateGreeting, 0);
    return () => clearTimeout(timeout);
  }, []);

  return (
    <div>
      <h1 className='font-medium text-3xl'>
        {greeting}, {firstName}!
      </h1>
      <h3 className='text-xl text-muted-foreground'>{contestName}</h3>
    </div>
  );
}
