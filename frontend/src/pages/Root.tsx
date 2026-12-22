import React from 'react';
import { Outlet } from 'react-router-dom';
import { Header } from '../components/Header';

export const Root: React.FC = () => (
  <div className="min-h-screen bg-background text-foreground">
    <Header />
    <main className="pt-16">
      <Outlet />
    </main>
  </div>
);
