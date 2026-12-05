import { Card } from 'antd';
import type { ReactNode } from 'react';
import { BrandLockup } from './BrandLockup';

export function AuthCard({
  heading,
  width = 420,
  children,
}: {
  heading?: string;
  width?: number;
  children: ReactNode;
}) {
  return (
    <div className="auth-screen">
      <Card
        className="auth-card"
        style={{ width, maxWidth: '100%' }}
        title={
          <div className="auth-card-brand">
            <BrandLockup variant="light" />
            {heading ? <div className="auth-card-heading">{heading}</div> : null}
          </div>
        }
      >
        {children}
      </Card>
    </div>
  );
}
