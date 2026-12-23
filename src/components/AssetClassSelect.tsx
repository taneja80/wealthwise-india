import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ASSET_CLASS_PRESETS,
  CORE_ASSET_CLASSES,
  CORE_ASSET_CLASS_LABELS,
  findAssetClassPreset,
  type CoreAssetClass,
  type TaxTreatmentValue,
} from "@contracts/constants";

export type AssetClassSelectChange = {
  assetClass: CoreAssetClass;
  assetClassLabel: string;
  defaultReturn?: number;
  defaultTax?: TaxTreatmentValue;
  isCustom: boolean;
};

type AssetClassSelectProps = {
  assetClass: CoreAssetClass;
  assetClassLabel?: string | null;
  onChange: (next: AssetClassSelectChange) => void;
  compact?: boolean;
  disabled?: boolean;
  showBucketLabel?: boolean;
};

const CUSTOM_VALUE = "__custom__";

export function AssetClassSelect({
  assetClass,
  assetClassLabel,
  onChange,
  compact = false,
  disabled = false,
  showBucketLabel = true,
}: AssetClassSelectProps) {
  const matchedPreset = findAssetClassPreset(assetClass, assetClassLabel);
  const [explicitCustom, setExplicitCustom] = useState(
    () => Boolean(assetClassLabel?.trim()) && !matchedPreset,
  );
  const isCustomMode = explicitCustom || (Boolean(assetClassLabel?.trim()) && !matchedPreset);
  const selectValue = isCustomMode ? CUSTOM_VALUE : (matchedPreset?.id ?? assetClass);

  const handleSelectChange = (value: string) => {
    if (value === CUSTOM_VALUE) {
      setExplicitCustom(true);
      onChange({
        assetClass,
        assetClassLabel: matchedPreset ? "" : (assetClassLabel ?? ""),
        isCustom: true,
      });
      return;
    }
    setExplicitCustom(false);
    const preset = ASSET_CLASS_PRESETS.find((p) => p.id === value);
    if (preset) {
      onChange({
        assetClass: preset.coreBucket,
        assetClassLabel: preset.label,
        defaultReturn: preset.defaultReturn,
        defaultTax: preset.defaultTax,
        isCustom: false,
      });
    }
  };

  return (
    <div className={compact ? "space-y-1.5 min-w-[170px]" : "space-y-2"}>
      <Select value={selectValue} onValueChange={handleSelectChange} disabled={disabled}>
        <SelectTrigger className={compact ? "h-8 text-xs" : undefined}>
          <SelectValue placeholder="Select asset class" />
        </SelectTrigger>
        <SelectContent>
          {ASSET_CLASS_PRESETS.map((preset) => (
            <SelectItem key={preset.id} value={preset.id}>
              <span className="flex items-center gap-2">
                <span
                  className="inline-block h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: preset.color }}
                />
                <span>{preset.label}</span>
              </span>
            </SelectItem>
          ))}
          <SelectItem value={CUSTOM_VALUE}>Custom Asset Class…</SelectItem>
        </SelectContent>
      </Select>

      {isCustomMode && (
        <div className={compact ? "space-y-1.5" : "grid sm:grid-cols-2 gap-2"}>
          <div className="space-y-1">
            {!compact && <Label className="text-[11px] text-muted-foreground">Custom Class Name</Label>}
            <Input
              value={assetClassLabel ?? ""}
              maxLength={80}
              disabled={disabled}
              placeholder="e.g., Dubai Rental Villa, Angel Syndicate"
              className={compact ? "h-7 text-xs" : "h-9 text-sm"}
              onChange={(e) =>
                onChange({
                  assetClass,
                  assetClassLabel: e.target.value,
                  isCustom: true,
                })
              }
            />
          </div>
          <div className="space-y-1">
            {!compact && showBucketLabel && (
              <Label className="text-[11px] text-muted-foreground">Risk Bucket (Optimizer)</Label>
            )}
            <Select
              value={assetClass}
              disabled={disabled}
              onValueChange={(bucket) =>
                onChange({
                  assetClass: bucket as CoreAssetClass,
                  assetClassLabel: assetClassLabel ?? "",
                  isCustom: true,
                })
              }
            >
              <SelectTrigger className={compact ? "h-7 text-xs" : "h-9 text-sm"}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CORE_ASSET_CLASSES.map((bucket) => (
                  <SelectItem key={bucket} value={bucket}>
                    {CORE_ASSET_CLASS_LABELS[bucket]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    </div>
  );
}
