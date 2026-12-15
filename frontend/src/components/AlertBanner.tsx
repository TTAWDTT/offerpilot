import { Alert, Button } from '@heroui/react';

export type BannerTone = 'error' | 'success' | 'info' | 'warning';

interface AlertBannerProps {
  readonly tone: BannerTone;
  readonly title?: string;
  readonly message: string;
  readonly details?: readonly string[];
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly onDismiss?: () => void;
}

const ALERT_COLOR_MAP: Readonly<Record<BannerTone, 'danger' | 'success' | 'primary' | 'warning'>> = {
  error: 'danger',
  success: 'success',
  info: 'primary',
  warning: 'warning'
};

export function AlertBanner({
  tone,
  title,
  message,
  details,
  actionLabel,
  onAction,
  onDismiss
}: AlertBannerProps) {
  const description =
    details && details.length > 0 ? `${message} (${details.join('；')})` : message;

  return (
    <Alert
      color={ALERT_COLOR_MAP[tone]}
      variant="flat"
      title={title}
      description={description}
      isClosable={Boolean(onDismiss)}
      onClose={onDismiss}
      endContent={
        actionLabel && onAction ? (
          <Button color={ALERT_COLOR_MAP[tone]} size="sm" variant="flat" onPress={onAction}>
            {actionLabel}
          </Button>
        ) : undefined
      }
    />
  );
}
