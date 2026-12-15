import {
  Button, Checkbox, Popover, PopoverContent, PopoverTrigger, Select, SelectItem, Tab, Tabs
} from '@heroui/react';
import { SlidersHorizontal } from 'lucide-react';
import type { RadarFilters, RadarPage } from '../api/radar';

interface RadarControlsProps {
  page: RadarPage | null;
  direct: boolean;
  filters: RadarFilters;
  starred: string[];
  onChange: (patch: Partial<RadarFilters>) => void;
  onClear: () => void;
}

export function RadarControls({ page, direct, filters, starred, onChange, onClear }: RadarControlsProps) {
  const extras = [filters.degree, filters.graduateYear, filters.companies, filters.includeStale]
    .filter(Boolean).length;

  return (
    <div className="grid w-full min-w-0 grid-cols-2 items-center gap-2 md:grid-cols-[auto_1fr_1fr_1fr_132px] lg:w-auto lg:grid-cols-[auto_120px_126px_116px_132px]">
      <Tabs
        aria-label="岗位类型"
        color="primary"
        radius="full"
        variant="light"
        className="col-span-2 md:col-span-1"
        classNames={{ tabList: 'gap-0' }}
        selectedKey={filters.applicationType ?? 'all'}
        onSelectionChange={(key) => onChange({ applicationType: key === 'JOB' || key === 'INTERNSHIP' ? key : undefined })}
      >
        <Tab key="all" title="全部" />
        <Tab key="JOB" title={direct ? '全职' : '校招'} />
        <Tab key="INTERNSHIP" title="实习" />
      </Tabs>
      <Select
        aria-label="城市"
        placeholder="全部城市"
        selectionMode="multiple"
        selectedKeys={filters.city ?? []}
        onSelectionChange={(keys) => onChange({ city: keys === 'all' ? [] : Array.from(keys, String) })}
        renderValue={(items) => items.length > 1 ? `${items.length} 个城市` : items[0]?.textValue}
        maxListboxHeight={300}
      >
        {(page?.cities ?? []).map((city) => <SelectItem key={city}>{city}</SelectItem>)}
      </Select>
      <Select
        aria-label="方向"
        selectedKeys={[filters.category ?? 'all']}
        disallowEmptySelection
        onChange={(event) => onChange({ category: event.target.value === 'all' ? undefined : event.target.value })}
      >
        {['all', ...(page?.categories ?? [])].map((category) => (
          <SelectItem key={category}>{category === 'all' ? '全部方向' : category}</SelectItem>
        ))}
      </Select>
      <Select
        aria-label="排序"
        disallowEmptySelection
        selectedKeys={[filters.sort ?? 'recommended']}
        onChange={({ target }) => onChange({ sort: target.value as RadarFilters['sort'] })}
      >
        <SelectItem key="recommended">推荐排序</SelectItem>
        <SelectItem key="latest">最新发现</SelectItem>
        <SelectItem key="deadline">即将截止</SelectItem>
      </Select>
      <Popover placement="bottom-end">
        <PopoverTrigger>
          <Button
            variant="flat"
            color={extras ? 'primary' : 'default'}
            startContent={<SlidersHorizontal size={16} />}
          >
            更多筛选{extras ? ` · ${extras}` : ''}
          </Button>
        </PopoverTrigger>
        <PopoverContent aria-label="更多筛选" className="w-72 items-stretch gap-4 p-4">
          <div className="flex gap-2">
            <Select
              aria-label="学历"
              disallowEmptySelection
              selectedKeys={[filters.degree ?? 'all']}
              onChange={({ target }) => onChange({ degree: target.value === 'all' ? undefined : target.value })}
            >
              {['all', ...(page?.degrees ?? [])].map((degree) => (
                <SelectItem key={degree}>{degree === 'all' ? '全部学历' : degree}</SelectItem>
              ))}
            </Select>
            <Select
              aria-label="届次"
              disallowEmptySelection
              selectedKeys={[String(filters.graduateYear ?? 'all')]}
              onChange={({ target }) => onChange({ graduateYear: target.value === 'all' ? undefined : Number(target.value) })}
            >
              {['all', ...(page?.years ?? []).map(String)].map((year) => (
                <SelectItem key={year}>{year === 'all' ? '全部届次' : `${year} 届`}</SelectItem>
              ))}
            </Select>
          </div>
          <Checkbox
            size="sm"
            isSelected={Boolean(filters.companies)}
            onValueChange={(checked) => onChange({ companies: checked ? starred : undefined })}
          >
            仅看关注企业（{starred.length}）
          </Checkbox>
          <Checkbox
            size="sm"
            isSelected={Boolean(filters.includeStale)}
            onValueChange={(includeStale) => onChange({ includeStale })}
          >
            包含待核实岗位
          </Checkbox>
          <Button size="sm" variant="flat" onPress={onClear}>清除筛选</Button>
        </PopoverContent>
      </Popover>
    </div>
  );
}
