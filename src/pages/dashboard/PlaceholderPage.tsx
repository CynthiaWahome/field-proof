import { Construction } from 'lucide-react';

interface PlaceholderPageProps {
  title: string;
  description?: string;
}

const PlaceholderPage = ({ title, description }: PlaceholderPageProps) => {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="bg-card rounded-xl border p-12 text-center space-y-3">
        <Construction className="w-12 h-12 mx-auto text-muted-foreground" />
        <p className="font-medium text-lg">Coming Soon</p>
        <p className="text-muted-foreground max-w-md mx-auto">
          {description || `The ${title} feature is being built. Check back soon.`}
        </p>
      </div>
    </div>
  );
};

export default PlaceholderPage;
