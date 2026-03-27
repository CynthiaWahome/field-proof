import ApprovalFlow from '@/components/admin/ApprovalFlow';
import { APPROVAL_STATUS } from '@/lib/constants';

const SupervisorApprovalsPage = () => (
  <ApprovalFlow
    pendingStatus={APPROVAL_STATUS.PENDING_SUPERVISOR}
    approvedStatus={APPROVAL_STATUS.PENDING_MANAGER}
    signatureField="supervisor_signed_url"
    roleLabel="supervisor"
  />
);

export default SupervisorApprovalsPage;
