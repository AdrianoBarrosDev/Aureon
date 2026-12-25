import { useMemo, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { LoadingState } from '../../../components/common/LoadingState';
import { ApiClientError } from '../../../services/api-client';
import {
  CloseButton,
  ModalBackdrop,
  ModalCard,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '../components/modal-styles';
import { financeQueryKeys } from '../hooks/useFinance';
import { useFinanceMutations } from '../hooks/useFinanceMutations';
import { financeApi } from '../services/finance-api';
import type { CategoryType, FinancialCategory } from '../types';

const PRESET_COLORS = [
  '#EF4444',
  '#F59E0B',
  '#10B981',
  '#14B8A6',
  '#3B82F6',
  '#6366F1',
  '#8B5CF6',
  '#EC4899',
  '#6B7280',
];

const PageWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

const TopBar = styled.div`
  display: flex;
  align-items: center;
`;

const Header = styled.header`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const Title = styled.h1`
  font-size: 1.5rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};

  ${({ theme }) => theme.media.mobile} {
    font-size: 1.25rem;
  }
`;

const Subtitle = styled.p`
  font-size: 0.9375rem;
  color: ${({ theme }) => theme.colors.textSecondary};

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.875rem;
  }
`;

const Banner = styled.div<{ $variant: 'success' | 'error' }>`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 16px;
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: 0.9375rem;
  background-color: ${({ theme, $variant }) =>
    $variant === 'success' ? theme.colors.incomeSoft : theme.colors.expenseSoft};
  color: ${({ theme, $variant }) =>
    $variant === 'success' ? theme.colors.income : theme.colors.expense};
  border: 1px solid
    ${({ theme, $variant }) =>
      $variant === 'success' ? theme.colors.income : theme.colors.expense};

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const SectionsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.tabletDown} {
    grid-template-columns: 1fr;
  }
`;

const AddForm = styled.form`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.mobile} {
    & > button[type='submit'] {
      width: 100%;
    }
  }
`;

const TextInput = styled.input`
  flex: 1;
  min-width: 140px;
  padding: 9px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 0.875rem;

  ${({ theme }) => theme.media.tabletDown} {
    min-height: 44px;
    font-size: 1rem;
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.primary};
  }
`;

const ColorInput = styled.input`
  width: 38px;
  height: 38px;
  padding: 2px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  cursor: pointer;
  flex-shrink: 0;

  ${({ theme }) => theme.media.tabletDown} {
    width: 44px;
    height: 44px;
  }
`;

const SwatchesRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: ${({ theme }) => theme.spacing.md};
  flex-wrap: wrap;
`;

const SwatchButton = styled.button<{ $color: string; $active: boolean }>`
  width: 24px;
  height: 24px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ $color }) => $color};
  border: 2px solid
    ${({ theme, $active }) => ($active ? theme.colors.textPrimary : 'transparent')};
  cursor: pointer;
  padding: 0;

  ${({ theme }) => theme.media.tabletDown} {
    width: 32px;
    height: 32px;
  }
`;

const CategoryList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const CategoryRow = styled.li`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  flex-wrap: wrap;
`;

const CategoryInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
`;

const ColorDot = styled.span<{ $color: string }>`
  width: 12px;
  height: 12px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ $color }) => $color};
  flex-shrink: 0;
`;

const CategoryName = styled.span`
  font-size: 0.9375rem;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textPrimary};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ProtectedBadge = styled.span`
  font-size: 0.75rem;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.accentSoft};
  color: ${({ theme }) => theme.colors.primary};
  white-space: nowrap;
  flex-shrink: 0;
`;

const Actions = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
`;

const WarningBox = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.warningSoft};
  border: 1px solid ${({ theme }) => theme.colors.warning};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 0.9375rem;
  line-height: 1.5;
  margin-bottom: ${({ theme }) => theme.spacing.md};
`;

interface PendingReassignTarget {
  category: FinancialCategory;
  linkedCount: number;
  fallbackCategoryName: string;
}

interface CategorySectionProps {
  title: string;
  subtitle: string;
  categoryType: CategoryType;
  categories: FinancialCategory[];
  isBusy: boolean;
  onCreate: (payload: { name: string; category_type: CategoryType; color: string }) => Promise<void>;
  onUpdate: (id: string, payload: { name: string; color: string }) => Promise<void>;
  onDelete: (category: FinancialCategory) => Promise<void>;
}

function CategorySection({
  title,
  subtitle,
  categoryType,
  categories,
  isBusy,
  onCreate,
  onUpdate,
  onDelete,
}: CategorySectionProps) {
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(categoryType === 'expense' ? '#6366F1' : '#10B981');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingColor, setEditingColor] = useState('#6B7280');

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    await onCreate({ name: trimmed, category_type: categoryType, color: newColor });
    setNewName('');
  };

  const startEdit = (cat: FinancialCategory) => {
    setEditingId(cat.id);
    setEditingName(cat.name);
    setEditingColor(cat.color ?? '#6B7280');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingName('');
  };

  const saveEdit = async (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    await onUpdate(id, { name: trimmed, color: editingColor });
    setEditingId(null);
  };

  return (
    <Card title={title} subtitle={subtitle}>
      <AddForm onSubmit={(e) => void handleAdd(e)}>
        <TextInput
          type="text"
          placeholder="Nome da nova categoria..."
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          disabled={isBusy}
          aria-label={`Nova categoria de ${categoryType === 'expense' ? 'despesa' : 'receita'}`}
        />
        <ColorInput
          type="color"
          value={newColor}
          onChange={(e) => setNewColor(e.target.value)}
          disabled={isBusy}
          aria-label="Cor da categoria"
        />
        <Button type="submit" size="sm" disabled={isBusy || newName.trim().length === 0}>
          <Plus size={15} />
          Adicionar
        </Button>
      </AddForm>

      <SwatchesRow>
        {PRESET_COLORS.map((hex) => (
          <SwatchButton
            key={hex}
            type="button"
            $color={hex}
            $active={newColor.toUpperCase() === hex}
            onClick={() => setNewColor(hex)}
            aria-label={`Selecionar cor ${hex}`}
          />
        ))}
      </SwatchesRow>

      <CategoryList>
        {categories.map((cat) => {
          const isProtected = Boolean(cat.is_protected);
          const isEditing = editingId === cat.id;

          return (
            <CategoryRow key={cat.id}>
              {isEditing ? (
                <>
                  <CategoryInfo>
                    <ColorInput
                      type="color"
                      value={editingColor}
                      onChange={(e) => setEditingColor(e.target.value)}
                      disabled={isBusy}
                      aria-label={`Editar cor de ${cat.name}`}
                    />
                    <TextInput
                      type="text"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      disabled={isBusy}
                      aria-label={`Editar nome de ${cat.name}`}
                    />
                  </CategoryInfo>
                  <Actions>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isBusy || editingName.trim().length === 0}
                      onClick={() => void saveEdit(cat.id)}
                      aria-label="Salvar categoria"
                    >
                      <Check size={14} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      onClick={cancelEdit}
                      aria-label="Cancelar edição"
                    >
                      <X size={14} />
                    </Button>
                  </Actions>
                </>
              ) : (
                <>
                  <CategoryInfo>
                    <ColorDot $color={cat.color ?? '#6B7280'} />
                    <CategoryName>{cat.name}</CategoryName>
                    {isProtected && (
                      <ProtectedBadge title="Categoria padrão: não pode ser excluída, apenas renomeada">
                        Padrão
                      </ProtectedBadge>
                    )}
                  </CategoryInfo>
                  <Actions>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => startEdit(cat)}
                      aria-label={`Editar categoria ${cat.name}`}
                    >
                      <Pencil size={14} />
                    </Button>
                    {!isProtected && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void onDelete(cat)}
                        aria-label={`Excluir categoria ${cat.name}`}
                      >
                        <Trash2 size={14} />
                      </Button>
                    )}
                  </Actions>
                </>
              )}
            </CategoryRow>
          );
        })}
      </CategoryList>
    </Card>
  );
}

export function CategorySettingsPage() {
  const navigate = useNavigate();
  const categoriesQuery = useQuery({
    queryKey: financeQueryKeys.categories(),
    queryFn: () => financeApi.getCategories(),
  });
  const { createCategory, updateCategory, deleteCategory } = useFinanceMutations();

  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);
  const [reassignTarget, setReassignTarget] = useState<PendingReassignTarget | null>(null);

  const expenseCategories = useMemo(
    () => (categoriesQuery.data ?? []).filter((c) => c.category_type === 'expense'),
    [categoriesQuery.data],
  );

  const incomeCategories = useMemo(
    () => (categoriesQuery.data ?? []).filter((c) => c.category_type === 'income'),
    [categoriesQuery.data],
  );

  const isBusy =
    createCategory.isPending || updateCategory.isPending || deleteCategory.isPending;

  const handleCreate = async (payload: {
    name: string;
    category_type: CategoryType;
    color: string;
  }) => {
    setFeedback(null);
    try {
      const created = await createCategory.mutateAsync(payload);
      setFeedback({
        variant: 'success',
        message: `Categoria "${created.name}" adicionada com sucesso.`,
      });
    } catch (error) {
      setFeedback({
        variant: 'error',
        message: error instanceof Error ? error.message : 'Erro ao criar categoria.',
      });
    }
  };

  const handleUpdate = async (id: string, payload: { name: string; color: string }) => {
    setFeedback(null);
    try {
      const updated = await updateCategory.mutateAsync({ id, payload });
      setFeedback({
        variant: 'success',
        message: `Categoria "${updated.name}" atualizada com sucesso.`,
      });
    } catch (error) {
      setFeedback({
        variant: 'error',
        message: error instanceof Error ? error.message : 'Erro ao atualizar categoria.',
      });
    }
  };

  const handleDelete = async (category: FinancialCategory) => {
    setFeedback(null);
    try {
      await deleteCategory.mutateAsync({ id: category.id, reassign: false });
      setFeedback({
        variant: 'success',
        message: `Categoria "${category.name}" excluída com sucesso.`,
      });
    } catch (error) {
      if (error instanceof ApiClientError && error.code === 'CATEGORY_IN_USE') {
        const details = (error.details ?? {}) as {
          linkedCount?: number;
          fallbackCategoryName?: string;
        };
        const defaultFallback =
          category.category_type === 'expense' ? 'Outras Despesas' : 'Outras Receitas';
        setReassignTarget({
          category,
          linkedCount: details.linkedCount ?? 1,
          fallbackCategoryName: details.fallbackCategoryName ?? defaultFallback,
        });
        return;
      }
      setFeedback({
        variant: 'error',
        message: error instanceof Error ? error.message : 'Erro ao excluir categoria.',
      });
    }
  };

  const handleConfirmReassignDelete = async () => {
    if (!reassignTarget) return;
    setFeedback(null);
    try {
      const result = await deleteCategory.mutateAsync({
        id: reassignTarget.category.id,
        reassign: true,
      });
      const moved = result.reassignedCount ?? reassignTarget.linkedCount;
      setFeedback({
        variant: 'success',
        message: `Categoria "${reassignTarget.category.name}" excluída. ${moved} lançamento(s) movido(s) para "${reassignTarget.fallbackCategoryName}".`,
      });
      setReassignTarget(null);
    } catch (error) {
      setReassignTarget(null);
      setFeedback({
        variant: 'error',
        message: error instanceof Error ? error.message : 'Erro ao excluir categoria.',
      });
    }
  };

  return (
    <PageWrapper>
      <TopBar>
        <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/settings')}>
          <ArrowLeft size={16} />
          Voltar
        </Button>
      </TopBar>

      <Header>
        <Title>Configurar Categorias</Title>
        <Subtitle>
          Categorias de despesas impactam as telas de Finanças e Cartões; categorias de receitas
          impactam a tela de Finanças.
        </Subtitle>
      </Header>

      {feedback && (
        <Banner $variant={feedback.variant}>
          {feedback.variant === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{feedback.message}</span>
        </Banner>
      )}

      {categoriesQuery.isLoading ? (
        <LoadingState message="Carregando categorias..." />
      ) : (
        <SectionsGrid>
          <CategorySection
            title="Categorias de Despesas"
            subtitle="Usadas em lançamentos de Finanças e compras de Cartões."
            categoryType="expense"
            categories={expenseCategories}
            isBusy={isBusy}
            onCreate={handleCreate}
            onUpdate={handleUpdate}
            onDelete={handleDelete}
          />

          <CategorySection
            title="Categorias de Receitas"
            subtitle="Usadas em lançamentos de rendimentos na tela de Finanças."
            categoryType="income"
            categories={incomeCategories}
            isBusy={isBusy}
            onCreate={handleCreate}
            onUpdate={handleUpdate}
            onDelete={handleDelete}
          />
        </SectionsGrid>
      )}

      {reassignTarget && (
        <ModalBackdrop onClick={() => !isBusy && setReassignTarget(null)}>
          <ModalCard onClick={(e) => e.stopPropagation()}>
            <ModalHeader>
              <ModalTitle>Excluir categoria em uso</ModalTitle>
              <CloseButton
                type="button"
                onClick={() => !isBusy && setReassignTarget(null)}
                aria-label="Fechar modal"
              >
                <X size={18} />
              </CloseButton>
            </ModalHeader>

            <WarningBox>
              <AlertTriangle size={20} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                Existem <strong>{reassignTarget.linkedCount}</strong>{' '}
                {reassignTarget.category.category_type === 'expense' ? 'despesa(s)' : 'receita(s)'}{' '}
                vinculada(s) à categoria <strong>{reassignTarget.category.name}</strong>. Se você
                apagá-la, todas elas serão movidas automaticamente para{' '}
                <strong>{reassignTarget.fallbackCategoryName}</strong>.
              </div>
            </WarningBox>

            <ModalFooter>
              <Button
                type="button"
                variant="secondary"
                disabled={isBusy}
                onClick={() => setReassignTarget(null)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={isBusy}
                onClick={() => void handleConfirmReassignDelete()}
              >
                {isBusy ? 'Excluindo...' : 'Confirmar Exclusão'}
              </Button>
            </ModalFooter>
          </ModalCard>
        </ModalBackdrop>
      )}
    </PageWrapper>
  );
}
