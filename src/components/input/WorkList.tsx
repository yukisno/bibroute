// src/components/input/WorkList.tsx
import React, { useState } from 'react';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Paper from '@mui/material/Paper';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import TablePagination from '@mui/material/TablePagination';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import ClearAllIcon from '@mui/icons-material/ClearAll';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import { useSettingsStore } from '../../stores/settingsStore';
import { useProjectStore } from '../../stores/projectStore';
import { Work } from '../../models/Work';
import { WorkEditor } from './WorkEditor';

export const WorkList: React.FC = () => {
  const { activeProjectId } = useSettingsStore();
  const { works, deleteWork, clearProjectData } = useProjectStore();

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Edit dialog state
  const [editingWork, setEditingWork] = useState<Work | null>(null);

  // Clear confirmation state
  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  if (!activeProjectId) return null;

  const handleChangePage = (_event: unknown, newPage: number) => {
    setPage(newPage);
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRowsPerPage(parseInt(event.target.value, 10));
    setPage(0);
  };

  const handleEditClick = (work: Work) => {
    setEditingWork(work);
  };

  const handleCloseEditor = () => {
    setEditingWork(null);
  };

  const handleDeleteClick = async (workId: string) => {
    if (window.confirm('この文献および関連する引用情報を削除しますか？')) {
      await deleteWork(activeProjectId, workId);
    }
  };

  const handleConfirmClear = async () => {
    await clearProjectData(activeProjectId);
    setClearDialogOpen(false);
  };

  const formatAuthors = (work: Work): string => {
    if (!work.authors || work.authors.length === 0) return 'Unknown';
    const names = work.authors.map(a => a.author.displayName);
    if (names.length <= 3) return names.join(', ');
    return `${names.slice(0, 3).join(', ')} et al.`;
  };

  const paginatedWorks = works.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

  return (
    <Box sx={{ mt: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 700 }}>
          インポート済み文献一覧 ({works.length} 件)
        </Typography>
        {works.length > 0 && (
          <Button
            variant="outlined"
            color="error"
            size="small"
            startIcon={<ClearAllIcon />}
            onClick={() => setClearDialogOpen(true)}
            sx={{ borderRadius: 2 }}
          >
            全削除
          </Button>
        )}
      </Box>

      {works.length === 0 ? (
        <Paper
          sx={{
            p: 4,
            textAlign: 'center',
            backgroundColor: 'background.paper',
            border: '1px dashed rgba(148, 163, 184, 0.2)',
            borderRadius: 3,
          }}
        >
          <Typography variant="body1" color="text.secondary">
            文献が登録されていません。上のフォームからBibTeXを入力するか、サンプルを読み込んでインポートしてください。
          </Typography>
        </Paper>
      ) : (
        <TableContainer component={Paper} sx={{ borderRadius: 3, border: '1px solid rgba(148, 163, 184, 0.12)' }}>
          <Table sx={{ minWidth: 650 }}>
            <TableHead sx={{ backgroundColor: 'rgba(148, 163, 184, 0.03)' }}>
              <TableRow>
                <TableCell sx={{ fontWeight: 600 }}>タイトル / DOI</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>著者</TableCell>
                <TableCell sx={{ fontWeight: 600, width: 80 }}>年</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>掲載（Journal/Conference）</TableCell>
                <TableCell sx={{ fontWeight: 600, width: 110 }}>世代 / 属性</TableCell>
                <TableCell sx={{ fontWeight: 600, width: 100 }} align="center">操作</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {paginatedWorks.map((work) => (
                <TableRow
                  key={work.id}
                  sx={{
                    '&:hover': { backgroundColor: 'rgba(148, 163, 184, 0.02)' },
                    transition: 'background-color 0.2s',
                  }}
                >
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {work.userModifiedTitle || work.title}
                    </Typography>
                    {work.doi && (
                      <Link
                        href={`https://doi.org/${work.doi}`}
                        target="_blank"
                        rel="noopener"
                        variant="caption"
                        sx={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 0.5,
                          color: 'secondary.main',
                          mt: 0.5,
                          '&:hover': { textDecoration: 'underline' }
                        }}
                      >
                        {work.doi} <OpenInNewIcon sx={{ fontSize: 10 }} />
                      </Link>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary">
                      {work.userModifiedAuthors || formatAuthors(work)}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary">
                      {work.publicationYear}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary">
                      {work.sourceName || 'Unknown'}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                      <Chip
                        label={work.isSeed ? 'Seed' : `Depth: ${work.collectionDepth}`}
                        color={work.isSeed ? 'primary' : 'default'}
                        size="small"
                        sx={{ fontWeight: 600 }}
                      />
                      {work.id.startsWith('temp_') && (
                        <Chip
                          label="未解決"
                          color="warning"
                          size="small"
                          variant="outlined"
                          sx={{ fontWeight: 600, fontSize: '0.675rem' }}
                        />
                      )}
                    </Box>
                  </TableCell>
                  <TableCell align="center">
                    <Box sx={{ display: 'flex', justifyContent: 'center' }}>
                      <IconButton size="small" onClick={() => handleEditClick(work)} color="primary">
                        <EditIcon sx={{ fontSize: 18 }} />
                      </IconButton>
                      <IconButton size="small" onClick={() => handleDeleteClick(work.id)} color="error">
                        <DeleteIcon sx={{ fontSize: 18 }} />
                      </IconButton>
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination
            rowsPerPageOptions={[5, 10, 25]}
            component="div"
            count={works.length}
            rowsPerPage={rowsPerPage}
            page={page}
            onPageChange={handleChangePage}
            onRowsPerPageChange={handleChangeRowsPerPage}
            sx={{ borderTop: '1px solid rgba(148, 163, 184, 0.12)' }}
            labelRowsPerPage="表示件数:"
          />
        </TableContainer>
      )}

      {/* Metadata Editor Modal */}
      {editingWork && (
        <WorkEditor
          work={editingWork}
          open={!!editingWork}
          onClose={handleCloseEditor}
        />
      )}

      {/* Clear Confirmation Dialog */}
      <Dialog open={clearDialogOpen} onClose={() => setClearDialogOpen(false)}>
        <DialogTitle sx={{ fontWeight: 700 }}>プロジェクトデータのクリア</DialogTitle>
        <DialogContent>
          <DialogContentText>
            現在インポートされているすべての文献と収集済みの引用データが削除されます。この操作は取り消せません。本当によろしいですか？
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setClearDialogOpen(false)} color="inherit">
            キャンセル
          </Button>
          <Button onClick={handleConfirmClear} variant="contained" color="error">
            削除実行
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
