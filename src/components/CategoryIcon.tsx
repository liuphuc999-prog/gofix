import React from 'react';
import {
  Armchair,
  Bike,
  Blinds,
  Bug,
  Building2,
  Camera,
  Car,
  Droplets,
  Flame,
  Hammer,
  Layers,
  PaintRoller,
  PanelTop,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Trees,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Zap,
  Droplets,
  Snowflake,
  Wind,
  Hammer,
  Building2,
  Layers,
  PaintRoller,
  ShieldCheck,
  Armchair,
  PanelTop,
  Flame,
  Blinds,
  Camera,
  Sparkles,
  Bike,
  Car,
  Trees,
  Bug,
  Wrench,
};

const TONE_MAP: Record<string, string> = {
  Zap: 'bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white',
  Camera: 'bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white',
  Blinds: 'bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white',
  Droplets: 'bg-sky-50 text-sky-600 group-hover:bg-sky-600 group-hover:text-white',
  Snowflake: 'bg-cyan-50 text-cyan-700 group-hover:bg-cyan-600 group-hover:text-white',
  Wind: 'bg-teal-50 text-teal-700 group-hover:bg-teal-600 group-hover:text-white',
  Sparkles: 'bg-teal-50 text-teal-700 group-hover:bg-teal-600 group-hover:text-white',
  Hammer: 'bg-orange-50 text-orange-600 group-hover:bg-orange-600 group-hover:text-white',
  Building2: 'bg-orange-50 text-orange-600 group-hover:bg-orange-600 group-hover:text-white',
  Layers: 'bg-orange-50 text-orange-600 group-hover:bg-orange-600 group-hover:text-white',
  PaintRoller: 'bg-rose-50 text-rose-600 group-hover:bg-rose-600 group-hover:text-white',
  Armchair: 'bg-amber-50 text-amber-700 group-hover:bg-amber-700 group-hover:text-white',
  PanelTop: 'bg-sky-50 text-sky-700 group-hover:bg-sky-700 group-hover:text-white',
  Flame: 'bg-rose-50 text-rose-600 group-hover:bg-rose-600 group-hover:text-white',
  Bike: 'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white',
  Car: 'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white',
  Trees: 'bg-green-50 text-green-700 group-hover:bg-green-600 group-hover:text-white',
  Bug: 'bg-lime-50 text-lime-700 group-hover:bg-lime-600 group-hover:text-white',
  ShieldCheck: 'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white',
  Wrench: 'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white',
};

export function getCategoryTone(iconName: string): string {
  return TONE_MAP[iconName] || 'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white';
}

export const CategoryIcon: React.FC<{ name: string; className?: string }> = ({
  name,
  className = 'w-4 h-4',
}) => {
  const Icon = ICON_MAP[name] || Wrench;
  return <Icon className={className} />;
};
