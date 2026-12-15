import { Button, Card, CardBody } from '@heroui/react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  readonly title: string;
  readonly action: string;
  readonly onAction: () => void;
}

export function EmptyState({ title, action, onAction }: EmptyStateProps) {
  return (
    <Card shadow="sm">
      <CardBody className="min-h-72 items-center justify-center gap-4 text-center">
        <Inbox className="text-default-400" size={36} strokeWidth={1.5} />
        <p role="status" className="text-default-600">{title}</p>
        <Button color="primary" variant="flat" onPress={onAction}>{action}</Button>
      </CardBody>
    </Card>
  );
}
