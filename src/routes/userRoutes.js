const { Router } = require('express');
const auth = require('../middleware/auth');
const ctrl = require('../controllers/userController');

const router = Router();

router.post('/token', ctrl.token);
router.post('/', ctrl.create);
router.get('/:id', ctrl.getById);
router.put('/:id', auth, ctrl.update);
router.delete('/:id', auth, ctrl.remove);

module.exports = router;
