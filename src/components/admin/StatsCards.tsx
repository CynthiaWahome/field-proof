import { Users, ClipboardCheck, FolderOpen, AlertTriangle, Ruler, BarChart3 } from 'lucide-react';

interface Props {
  stats: { field_workers: number; submissions: number; projects: number; flags: number; sqFt: number; reports: number };
}

const StatsCards = ({ stats }: Props) => {
  const cards = [
    { label: 'Projects', value: stats.projects, icon: FolderOpen, color: 'text-primary' },
    { label: 'FieldWorkers', value: stats.field_workers, icon: Users, color: 'text-primary' },
    { label: 'Submissions', value: stats.submissions, icon: ClipboardCheck, color: 'text-[hsl(var(--success))]' },
    { label: 'Total Sq Ft', value: stats.sqFt.toLocaleString(), icon: Ruler, color: 'text-primary' },
    { label: 'Open Flags', value: stats.flags, icon: AlertTriangle, color: 'text-[hsl(var(--warning))]' },
    { label: 'Reports', value: stats.reports, icon: BarChart3, color: 'text-primary' },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {cards.map((stat) => (
        <div key={stat.label} className="bg-card rounded-xl border p-4 flex items-start gap-3">
          <div className={`p-2 rounded-lg bg-muted ${stat.color}`}>
            <stat.icon className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xl font-bold">{stat.value}</p>
            <p className="text-xs text-muted-foreground">{stat.label}</p>
          </div>
        </div>
      ))}
    </div>
  );
};

export default StatsCards;
