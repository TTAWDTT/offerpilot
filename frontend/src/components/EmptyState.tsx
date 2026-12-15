import { Button } from '@heroui/react';

export function PaperPlane() {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" className="h-full w-full">
      <path d="M2 13.5 34 2 23.3 33.5l-7.6-12.7L2 13.5Z" fill="#14604d" />
      <path d="M11.7 18.7 34 2 15.7 20.8 11.7 29Z" fill="#83b89f" />
      <path d="m11.7 29 4-8.2 2.8 4.7z" fill="#103f34" />
    </svg>
  );
}

interface EmptyStateProps {
  readonly title: string;
  readonly action: string;
  readonly onAction: () => void;
}

export function EmptyState({ title, action, onAction }: EmptyStateProps) {
  return (
    <div className="flex min-h-[360px] flex-col items-center justify-center rounded-large border border-default-200 bg-white px-4 py-12 text-center sm:min-h-[420px]">
      <svg className="mb-5 w-full max-w-[340px]" viewBox="0 0 340 136" fill="none" aria-hidden="true">
        <circle cx="228" cy="57" r="26" fill="#f8e5c5" />
        <path fill="#eef4ef" d="M27 120V95h12V83h22v16h29V67h15v29h9V77h10v22h26V69h11v30h26V78h8V62h10v35h18V76h11v26h33V91h16v18h10v11z" />
        <g stroke="#91ac9f" strokeWidth="1.15" strokeLinejoin="round" strokeLinecap="round">
          <path d="M10 120h320M77 127h81m14 0h23m57-2h29M41 125h12" />
          <path d="M29 120v-14h17V94h16v26m5 0V88h8v32m40 0v-17h13v17m3 0V88h15v32m3 0v-11h17v11m59 0v-19h19v19m42 0V99h11v21m4 0v-10h12v10" fill="white" />
          <path d="M79 120 93 95v-29l2-21 2 21v29l14 25M87 120l8-19 8 19m-8-75V32" />
          <circle cx="95" cy="67" r="5.5" fill="#d1e6d9" />
          <circle cx="95" cy="94" r="10" fill="#d1e6d9" />
          <path d="M85 94h20m-15-27h10m-5 11v5" stroke="#578a72" />
          <path d="M173 120V83l4-4v-8h3v-7h3v-7h3v7h3v7h3v8l4 4v37m-12-63V47m-6 40v27m6-39v41m6-29v27" fill="white" />
          <path d="M198 120l6-64h13l4 64M207 61h7l-1 9h-5z" fill="#e0eee6" fillRule="evenodd" />
          <path d="M216 120q12-47 9-78l11-3q9 42 2 81Z" fill="white" />
          <path d="M224 119q15-42 12-79m-5 79q13-34 8-66M253 120v-10h29v10" />
          <path d="M22 64h20m-13-4c2-6 6-7 9-6 1-12 20-11 21 1 5-1 8 2 8 5H45m213 6h10m5 0h32c-2-5-5-6-9-6-3-10-17-9-19 0-4-1-8 1-9 3" stroke="#c3d3c6" />
        </g>
        <path d="M45 90c44-1 102-91 115-50 8 25-51 22-23-7 14-15 35-14 54-13" stroke="#38836c" strokeWidth="1.45" strokeLinecap="round" strokeDasharray="3 5" />
        <svg x="192" y="0" width="35" height="35"><PaperPlane /></svg>
      </svg>
      <p role="status" className="mb-4 text-base font-medium">{title}</p>
      <Button variant="bordered" className="h-9 bg-white px-5 text-sm" onPress={onAction}>
        {action}
      </Button>
    </div>
  );
}
