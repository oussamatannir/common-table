import type { ComponentType } from 'react';
import type { Role } from '../contract.ts';
import type { Seat } from './router.ts';
import Clients from './screens/dietitian/Clients.tsx';
import Meals from './screens/dietitian/Meals.tsx';
import Today from './screens/dietitian/Today.tsx';
import Week from './screens/dietitian/Week.tsx';
import Service from './screens/kitchen/Service.tsx';
import Stock from './screens/kitchen/Stock.tsx';
import MyDietitian from './screens/client/Dietitian.tsx';
import MyWeek from './screens/client/MyWeek.tsx';
import Progress from './screens/client/Progress.tsx';
import BreakIt from './screens/database/BreakIt.tsx';
import SchemaMap from './screens/database/Map.tsx';
import Questions from './screens/database/Questions.tsx';

export interface Screen { id: string; label: string; view: ComponentType; detail?: ComponentType }
export interface SeatInfo { label: string; role: Role; person: string; screens: Screen[] }

/** The first screen of a seat is its home. `detail` shows when the route has a parameter. */
export const SEATS: Record<Seat, SeatInfo> = {
  dietitian: {
    label: 'Dietitian', role: 'dietitian', person: 'Maya Haddad',
    screens: [
      { id: 'today', label: 'Today', view: Today },
      { id: 'clients', label: 'Clients', view: Clients, detail: Week },
      { id: 'meals', label: 'Meals', view: Meals },
    ],
  },
  kitchen: {
    label: 'Kitchen', role: 'kitchen', person: 'Rami Saliba',
    screens: [
      { id: 'service', label: 'Service', view: Service },
      { id: 'stock', label: 'Stock', view: Stock },
    ],
  },
  client: {
    label: 'Client', role: 'client', person: 'Lina Farah',
    screens: [
      { id: 'week', label: 'My week', view: MyWeek },
      { id: 'progress', label: 'Progress', view: Progress },
      { id: 'dietitian', label: 'Maya', view: MyDietitian },
    ],
  },
  database: {
    label: 'Database', role: 'dietitian', person: 'Maya Haddad',
    screens: [
      { id: 'break', label: 'Try to break it', view: BreakIt },
      { id: 'questions', label: 'Questions', view: Questions },
      { id: 'map', label: 'Map', view: SchemaMap },
    ],
  },
};
