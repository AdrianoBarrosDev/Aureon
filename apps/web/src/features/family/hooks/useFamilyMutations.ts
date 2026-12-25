import { useMutation, useQueryClient } from '@tanstack/react-query';
import { familyApi } from '../services/family-api';
import type {
  CreateFamilyPayload,
  CreateInvitePayload,
  CreateMemberAccountPayload,
  FamilyRole,
} from '../types';
import { familyKeys } from './useFamily';

export function useFamilyMutations() {
  const queryClient = useQueryClient();

  const invalidateFamily = async () => {
    await queryClient.invalidateQueries({ queryKey: familyKeys.all });
  };

  const createFamily = useMutation({
    mutationFn: (payload: CreateFamilyPayload) => familyApi.createFamily(payload),
    onSuccess: async (data) => {
      queryClient.setQueryData(familyKeys.info(), data);
      await invalidateFamily();
    },
  });

  const renameFamily = useMutation({
    mutationFn: (name: string) => familyApi.renameFamily(name),
    onSuccess: async () => {
      await invalidateFamily();
    },
  });

  const deleteFamily = useMutation({
    mutationFn: (currentPassword: string) => familyApi.deleteFamily(currentPassword),
    onSuccess: async () => {
      await invalidateFamily();
    },
  });

  const leaveFamily = useMutation({
    mutationFn: () => familyApi.leaveFamily(),
    onSuccess: async () => {
      await invalidateFamily();
    },
  });

  const createInvite = useMutation({
    mutationFn: (payload: CreateInvitePayload) => familyApi.createInvite(payload),
    onSuccess: async () => {
      await invalidateFamily();
    },
  });

  const cancelInvite = useMutation({
    mutationFn: (inviteId: string) => familyApi.cancelInvite(inviteId),
    onSuccess: async () => {
      await invalidateFamily();
    },
  });

  const acceptInvite = useMutation({
    mutationFn: (inviteId: string) => familyApi.acceptInvite(inviteId),
    onSuccess: async (data) => {
      queryClient.setQueryData(familyKeys.info(), data);
      await invalidateFamily();
    },
  });

  const declineInvite = useMutation({
    mutationFn: (inviteId: string) => familyApi.declineInvite(inviteId),
    onSuccess: async () => {
      await invalidateFamily();
    },
  });

  const createMemberAccount = useMutation({
    mutationFn: (payload: CreateMemberAccountPayload) => familyApi.createMemberAccount(payload),
    onSuccess: async () => {
      await invalidateFamily();
    },
  });

  const updateMemberRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: FamilyRole }) =>
      familyApi.updateMemberRole(userId, role),
    onSuccess: async () => {
      await invalidateFamily();
    },
  });

  const removeMember = useMutation({
    mutationFn: (userId: string) => familyApi.removeMember(userId),
    onSuccess: async () => {
      await invalidateFamily();
    },
  });

  return {
    createFamily,
    renameFamily,
    deleteFamily,
    leaveFamily,
    createInvite,
    cancelInvite,
    acceptInvite,
    declineInvite,
    createMemberAccount,
    updateMemberRole,
    removeMember,
  };
}
