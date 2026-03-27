import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface LocationFieldsProps {
  county: string;
  setCounty: (v: string) => void;
  subcounty: string;
  setSubcounty: (v: string) => void;
  ward: string;
  setWard: (v: string) => void;
  siteName: string;
  setSiteName: (v: string) => void;
  errors?: Record<string, string>;
}

export const LocationFields = ({
  county, setCounty,
  subcounty, setSubcounty,
  ward, setWard,
  siteName, setSiteName,
  errors = {}
}: LocationFieldsProps) => {
  const FieldError = ({ field }: { field: string }) =>
    errors[field] ? <p className="text-xs text-destructive mt-1">{errors[field]}</p> : null;

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor="county">County</Label>
          <Input 
            id="county"
            value={county} 
            onChange={(e) => setCounty(e.target.value)}
            placeholder="e.g. Nairobi"
          />
          <FieldError field="county" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="subcounty">Subcounty</Label>
          <Input 
            id="subcounty"
            value={subcounty} 
            onChange={(e) => setSubcounty(e.target.value)}
            placeholder="e.g. Westlands"
          />
          <FieldError field="subcounty" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor="ward">Ward</Label>
          <Input 
            id="ward"
            value={ward} 
            onChange={(e) => setWard(e.target.value)}
            placeholder="e.g. Parklands"
          />
          <FieldError field="ward" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="siteName">Site Name</Label>
          <Input 
            id="siteName"
            value={siteName} 
            onChange={(e) => setSiteName(e.target.value)}
            placeholder="e.g. Site 45A"
          />
          <FieldError field="siteName" />
        </div>
      </div>
    </>
  );
};
